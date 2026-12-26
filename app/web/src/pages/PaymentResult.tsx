import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { queryAlipayOrder, type QueryOrderResponse } from '../lib/api';
import { useRestrainedMotion } from '../lib/motion';
import {
  createWaitBuyerPayPoller,
  isValidManualTradeNo,
  resolvePaymentResult,
  WAIT_BUYER_PAY_POLL_DELAYS_MS,
  type WaitBuyerPayPollState,
} from '../lib/paymentResult';
import {
  clearPendingOrder,
  formatPendingOrderLabel,
  readPendingOrder,
  type PendingOrder,
} from '../lib/pendingOrder';
import { getDlcSceneMeta } from '../lib/scenes';
import type { DlcSceneId, MoltStage } from '../types/domain';

export interface PaymentResultProps {
  outTradeNo: string | null;
  stages: readonly MoltStage[];
  unlockedScenes: readonly DlcSceneId[];
  storageError?: string | null;
  isDemoMode?: boolean;
  onPendingOrderChange?: () => void;
  onUnlocked: (stageId: string, outTradeNo: string) => Promise<boolean>;
  onUnlockedScene: (scene: DlcSceneId, outTradeNo: string) => Promise<boolean>;
  onEnterUnlockedScene: (scene: DlcSceneId) => void;
  onOpenUnlockedExporter?: (stageId: string) => void;
  onReturnHome: () => void;
}

const IDLE_POLL_STATE: WaitBuyerPayPollState = {
  phase: 'idle',
  attemptIndex: 0,
  totalAttempts: WAIT_BUYER_PAY_POLL_DELAYS_MS.length,
  nextDelayMs: null,
};

function formatCreatedTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function PaymentResult({
  outTradeNo,
  stages,
  unlockedScenes,
  storageError,
  isDemoMode = false,
  onPendingOrderChange,
  onUnlocked,
  onUnlockedScene,
  onEnterUnlockedScene,
  onOpenUnlockedExporter,
  onReturnHome,
}: PaymentResultProps) {
  const { statusVariants, confirmVariants, tap } = useRestrainedMotion();
  const [manualTradeNo, setManualTradeNo] = useState<string | null>(null);
  const [inputTradeNo, setInputTradeNo] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [localPendingOrder, setLocalPendingOrder] = useState<PendingOrder | null>(() =>
    readPendingOrder({ demo: isDemoMode }),
  );
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<(QueryOrderResponse & { committed: boolean }) | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pollState, setPollState] = useState<WaitBuyerPayPollState>(IDLE_POLL_STATE);
  const [autoPollDisabled, setAutoPollDisabled] = useState(false);

  const pollerRef = useRef<ReturnType<typeof createWaitBuyerPayPoller> | null>(null);

  const activeTradeNo = (manualTradeNo ?? outTradeNo)?.trim() || null;

  const stopPoller = () => {
    if (pollerRef.current) {
      pollerRef.current.cancel();
      pollerRef.current = null;
    }
  };

  useEffect(() => {
    setLocalPendingOrder(readPendingOrder({ demo: isDemoMode }));
  }, [isDemoMode]);

  // Reset manual selection whenever the route prop changes.
  useEffect(() => {
    stopPoller();
    setManualTradeNo(null);
    setResult(null);
    setErrorMsg(null);
    setPollState(IDLE_POLL_STATE);
    setAutoPollDisabled(false);
  }, [outTradeNo]);

  const startLookup = (tradeNo: string, disableAutoPoll = false) => {
    stopPoller();
    setResult(null);
    setErrorMsg(null);
    setPollState(IDLE_POLL_STATE);
    setAutoPollDisabled(disableAutoPoll);
    setManualTradeNo(tradeNo);
    setAttempt((value) => value + 1);
  };

  const retry = () => {
    stopPoller();
    setResult(null);
    setErrorMsg(null);
    setPollState(IDLE_POLL_STATE);
    setAutoPollDisabled(false);
    setAttempt((value) => value + 1);
  };

  const manualRefreshPending = () => {
    stopPoller();
    setResult(null);
    setErrorMsg(null);
    setPollState(IDLE_POLL_STATE);
    setAutoPollDisabled(true);
    setAttempt((value) => value + 1);
  };

  const backToLookupForm = () => {
    stopPoller();
    setManualTradeNo('');
    setResult(null);
    setErrorMsg(null);
    setPollState(IDLE_POLL_STATE);
    setAutoPollDisabled(false);
    setInputError(null);
    setLocalPendingOrder(readPendingOrder({ demo: isDemoMode }));
  };

  const loading = !!activeTradeNo && !result && !errorMsg;
  const payment =
    result && activeTradeNo
      ? resolvePaymentResult(result, activeTradeNo, stages, unlockedScenes)
      : null;
  const purchasedScene =
    payment?.kind === 'scene' && payment.saved && result?.committed ? payment.sceneId : undefined;
  const sceneMeta = getDlcSceneMeta(purchasedScene);
  const stageId =
    payment?.kind === 'scroll' && payment.saved && result?.committed ? payment.stageId : undefined;
  const awaitingSave =
    (payment?.kind === 'scroll' || payment?.kind === 'scene') &&
    (!payment.saved || !result?.committed);

  const settlePendingStorage = useEffectEvent((tradeNo: string) => {
    const removed = clearPendingOrder({ demo: isDemoMode, outTradeNo: tradeNo });
    if (removed) {
      setLocalPendingOrder(readPendingOrder({ demo: isDemoMode }));
      onPendingOrderChange?.();
    }
  });

  const applyPayment = useEffectEvent(async (data: QueryOrderResponse, tradeNo: string) => {
    const target = resolvePaymentResult(data, tradeNo, stages, unlockedScenes);
    if (target.kind === 'scroll') {
      const saved = await onUnlocked(target.stageId, tradeNo);
      if (saved) settlePendingStorage(tradeNo);
      return saved;
    }
    if (target.kind === 'scene') {
      const saved = await onUnlockedScene(target.sceneId, tradeNo);
      if (saved) settlePendingStorage(tradeNo);
      return saved;
    }
    if (target.kind === 'closed' || target.kind === 'refunded') {
      settlePendingStorage(tradeNo);
    }
    return false;
  });

  useEffect(() => {
    if (!activeTradeNo) return;
    let active = true;
    const controller = new AbortController();
    queryAlipayOrder(activeTradeNo, { signal: controller.signal })
      .then(async (data) => {
        if (!active) return;
        const committed = await applyPayment(data, activeTradeNo).catch(() => false);
        if (active) setResult({ ...data, committed });
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setErrorMsg(
          err instanceof Error ? err.message : '暂时无法查到该笔订单状态，请稍后重试。',
        );
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeTradeNo, attempt]);

  // Finite automatic short polling (2s -> 4s -> 6s) when WAIT_BUYER_PAY.
  const isWaitingForBuyer = !errorMsg && payment?.kind === 'pending';
  const pollOnce = useEffectEvent(async (tradeNo: string, signal: AbortSignal) => {
    try {
      const data = await queryAlipayOrder(tradeNo, { signal });
      if (signal.aborted) return 'stop' as const;
      const committed = await applyPayment(data, tradeNo).catch(() => false);
      if (signal.aborted) return 'stop' as const;
      setResult({ ...data, committed });
      const next = resolvePaymentResult(data, tradeNo, stages, unlockedScenes);
      return next.kind === 'pending' ? ('continue' as const) : ('stop' as const);
    } catch (err) {
      if (signal.aborted) return 'stop' as const;
      setErrorMsg(
        err instanceof Error ? err.message : '暂时无法查到该笔订单状态，请稍后重试。',
      );
      return 'stop' as const;
    }
  });

  useEffect(() => {
    if (!activeTradeNo || !isWaitingForBuyer || autoPollDisabled) {
      stopPoller();
      return;
    }
    const poller = createWaitBuyerPayPoller({
      delaysMs: WAIT_BUYER_PAY_POLL_DELAYS_MS,
      onPoll: (_attemptIndex, signal) => pollOnce(activeTradeNo, signal),
      onStateChange: setPollState,
    });
    pollerRef.current = poller;
    poller.start();
    return () => {
      poller.cancel();
      if (pollerRef.current === poller) {
        pollerRef.current = null;
      }
    };
  }, [activeTradeNo, isWaitingForBuyer, autoPollDisabled]);

  const handleManualSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = inputTradeNo.trim();
    if (!trimmed) {
      setInputError('请先粘贴或输入商户订单号。');
      return;
    }
    if (!isValidManualTradeNo(trimmed)) {
      setInputError('订单号格式不正确，请输入以 SS 或 SSGH 开头的商户订单号。');
      return;
    }
    setInputError(null);
    startLookup(trimmed);
  };

  const handleReturnHome = () => {
    stopPoller();
    onReturnHome();
  };

  const renderPollingHint = () => {
    if (pollState.phase === 'scheduled' && pollState.nextDelayMs) {
      const sec = Math.round(pollState.nextDelayMs / 1000);
      return `支付结果同步中，将在 ${sec} 秒后自动复查（第 ${pollState.attemptIndex}/${pollState.totalAttempts} 次）…`;
    }
    if (pollState.phase === 'polling') {
      return `正在自动复查支付状态（第 ${pollState.attemptIndex}/${pollState.totalAttempts} 次）…`;
    }
    if (pollState.phase === 'exhausted') {
      return `已完成 ${pollState.totalAttempts} 次自动复查；如已付款，请点击下方按钮手动刷新。`;
    }
    return '如已付款，请点击下方按钮刷新查询，无需重复付款。';
  };

  return (
    <div className="paper-grain flex min-h-[100dvh] items-center justify-center px-4 py-8 text-[#2F2923]">
      <main className="parchment-note w-full max-w-[440px] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] tracking-wider text-[#6C6156]">SNACKSNAKE · 情绪贪吃蛇</p>
            <h1 className="font-storybook mt-1 text-lg font-semibold text-[#2F2923]">支付宝订单</h1>
          </div>
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1677FF] text-xs font-bold text-white shadow-xs"
          >
            支
          </span>
        </div>

        {!activeTradeNo ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl border border-[#3D2F26]/18 bg-[#F3EDE2]/80 p-4 text-xs leading-relaxed text-[#5C4E41]">
              <p className="font-medium text-[#2F2923]">缺少订单号，无法直接确认付款结果</p>
              <p className="mt-1.5">
                {localPendingOrder
                  ? '所有付款权益均以服务端核验为准。可在下方一键核验本机最近订单，或手动输入商户订单号查询。'
                  : '所有付款权益均以服务端核验为准。如已完成付款，请在下方输入支付宝账单中的商户订单号查询。'}
              </p>
            </div>

            {localPendingOrder && (
              <motion.section
                variants={statusVariants}
                initial="initial"
                animate="animate"
                className="rounded-2xl border border-[#B68D65]/75 bg-[#FAF1E1] p-4 text-xs text-[#4A3828]"
              >
                <p className="text-[11px] font-medium text-[#6B5440]">检测到本机最近待核验订单</p>
                <p className="font-storybook mt-1 text-sm font-semibold text-[#2F2923]">
                  {formatPendingOrderLabel(localPendingOrder)}
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-[#5C4E41]">
                  {localPendingOrder.outTradeNo}
                </p>
                {formatCreatedTime(localPendingOrder.createdAt) && (
                  <p className="mt-0.5 text-[10px] text-[#7D6C5D]">
                    发起时间：{formatCreatedTime(localPendingOrder.createdAt)}
                  </p>
                )}
                <motion.button
                  type="button"
                  whileTap={tap}
                  onClick={() => startLookup(localPendingOrder.outTradeNo)}
                  className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#8F382E] px-4 text-xs font-semibold text-[#FFFDF9] transition hover:bg-[#7A2F26]"
                >
                  核验本机最近订单
                </motion.button>
              </motion.section>
            )}

            <form
              onSubmit={handleManualSubmit}
              noValidate
              className="rounded-2xl border border-[#3D2F26]/18 bg-[#FFFDF9] p-4"
            >
              <label
                htmlFor="manual-out-trade-no"
                className="block text-xs font-semibold text-[#2F2923]"
              >
                手动输入商户订单号核验
              </label>
              <p id="manual-out-trade-no-hint" className="mt-1 text-[11px] text-[#6C6156]">
                可在支付宝账单详情的「商户订单号」中找到（通常以 SS 或 SSGH 开头）。
              </p>
              <input
                id="manual-out-trade-no"
                name="outTradeNo"
                type="text"
                value={inputTradeNo}
                onChange={(event) => {
                  setInputTradeNo(event.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="例如 SS1796859519069F200DA"
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                aria-describedby="manual-out-trade-no-hint"
                aria-invalid={Boolean(inputError)}
                className="mt-2.5 min-h-[44px] w-full rounded-xl border border-[#8C6545]/45 bg-[#FDFBF7] px-3 py-2 font-mono text-base text-[#2F2923] placeholder:text-[#8C7E70] focus:border-[#4A3F35] focus:outline-none sm:text-sm"
              />
              {inputError && (
                <p role="alert" className="mt-1.5 text-xs text-[#8F382E]">
                  {inputError}
                </p>
              )}
              <motion.button
                type="submit"
                whileTap={tap}
                className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#4A3F35] bg-[#F7F2E8] px-4 text-xs font-semibold text-[#2F2923] transition hover:bg-[#EDE4D4]"
              >
                查询订单状态
              </motion.button>
            </form>
          </div>
        ) : loading ? (
          <motion.div
            variants={statusVariants}
            initial="initial"
            animate="animate"
            role="status"
            className="mt-4 rounded-2xl border border-[#3D2F26]/20 bg-[#F3EDE2]/80 p-4 text-xs text-[#5C4E41]"
          >
            正在核验订单 <span className="break-all font-mono">{activeTradeNo}</span>…
          </motion.div>
        ) : errorMsg || payment?.kind === 'unconfirmed' ? (
          <motion.div
            variants={statusVariants}
            initial="initial"
            animate="animate"
            className="mt-4 rounded-2xl border border-[#8F382E]/40 bg-[#FFF5F4] p-4 text-xs text-[#8F382E]"
            role="alert"
          >
            <p className="font-medium">暂未确认支付结果</p>
            <p className="mt-1">{errorMsg || '请保留订单号，稍后重新查询。'}</p>
            <p className="mt-1 break-all font-mono">{activeTradeNo}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={retry}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#8F382E] bg-[#FFFDF9] px-3.5 text-xs font-medium text-[#8F382E] transition hover:bg-[#8F382E] hover:text-white"
              >
                重新查询订单状态
              </button>
              <button
                type="button"
                onClick={backToLookupForm}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#8C6545]/40 bg-[#FAF5EB] px-3.5 text-xs font-medium text-[#4A3F35] transition hover:bg-[#F3EDE2]"
              >
                核验其他订单号
              </button>
            </div>
          </motion.div>
        ) : payment?.kind === 'unbound' || payment?.kind === 'missingStage' || awaitingSave ? (
          <motion.div
            variants={statusVariants}
            initial="initial"
            animate="animate"
            className="mt-4 rounded-2xl border border-[#B68D65]/60 bg-[#F7ECDA] p-4 text-xs leading-relaxed text-[#5A4635]"
            role="alert"
          >
            <p className="font-medium text-[#2F2923]">
              {awaitingSave ? '付款已核验，本机未能保存解锁信息' : '付款已核验，画卷尚未解锁'}
            </p>
            <p className="mt-1">
              {payment?.kind === 'missingStage'
                ? '本机找不到对应阶段。请在保留该阶段记录的原浏览器中打开此页。'
                : payment?.kind === 'unbound'
                  ? '暂时无法确认订单对应的蜕皮阶段。'
                  : storageError}
              请保留订单号，稍后重新查询，无需重复付款。
            </p>
            <p className="mt-1 break-all font-mono">{activeTradeNo}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#3D2F26] bg-[#FAF5EB] px-3.5 text-xs font-medium text-[#2F2923] transition hover:bg-[#F3EDE2]"
            >
              重新查询订单状态
            </button>
          </motion.div>
        ) : result && (purchasedScene || stageId) ? (
          <motion.div
            variants={confirmVariants}
            initial="initial"
            animate="animate"
            className="mt-4 rounded-2xl border border-[#4F7E7B]/50 bg-[#EEF5F3] p-4 text-xs text-[#2A4D50]"
            role="status"
          >
            <p className="font-storybook text-sm font-semibold">
              已核验付款成功 · {sceneMeta?.name ?? '精装水彩回忆画卷'}已解锁
            </p>
            <dl className="mt-2.5 space-y-1 text-[11px] text-[#3D5A5C]">
              <div className="flex justify-between gap-2">
                <dt className="shrink-0">商户订单号</dt>
                <dd className="break-all text-right font-mono">{result.order.outTradeNo}</dd>
              </div>
              {result.order.alipayTradeNo && (
                <div className="flex justify-between gap-2">
                  <dt className="shrink-0">支付宝交易号</dt>
                  <dd className="break-all text-right font-mono">{result.order.alipayTradeNo}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="shrink-0">支付金额</dt>
                <dd className="font-mono">¥{result.order.totalAmount}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="shrink-0">交易状态</dt>
                <dd className="font-mono">{result.tradeStatus}</dd>
              </div>
            </dl>
            {stageId && (
              <p className="mt-2.5 text-[11px]">
                在「蜕皮纪念册」可导出本阶段的私藏版、分享版画卷和 3 套明信片。
              </p>
            )}
          </motion.div>
        ) : payment?.kind === 'refunded' || payment?.kind === 'closed' ? (
          <motion.div
            variants={statusVariants}
            initial="initial"
            animate="animate"
            className="mt-4 rounded-2xl border border-[#B68D65]/60 bg-[#F7ECDA] p-4 text-xs text-[#5A4635]"
          >
            <p className="font-medium text-[#2F2923]">
              {payment.kind === 'refunded' ? '此订单已退款。' : '此订单已关闭。'}
            </p>
            <p className="mt-1 break-all font-mono text-[11px]">{activeTradeNo}</p>
            <button
              type="button"
              onClick={backToLookupForm}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#8C6545]/50 bg-[#FAF5EB] px-3.5 text-xs font-medium text-[#2F2923] transition hover:bg-[#F3EDE2]"
            >
              核验其他订单号
            </button>
          </motion.div>
        ) : (
          <motion.div
            variants={statusVariants}
            initial="initial"
            animate="animate"
            className="mt-4 rounded-2xl border border-[#B68D65]/60 bg-[#F7ECDA] p-4 text-xs text-[#5A4635]"
          >
            <p className="font-medium text-[#2F2923]">等待付款</p>
            <p className="mt-1">
              商户订单号：<span className="break-all font-mono">{activeTradeNo}</span>
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#6B5440]" role="status">
              {renderPollingHint()}
            </p>
            <button
              type="button"
              onClick={manualRefreshPending}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#3D2F26] bg-[#FAF5EB] px-4 text-xs font-medium text-[#2F2923] transition hover:bg-[#F3EDE2]"
            >
              刷新查询结果
            </button>
          </motion.div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#3D2F26]/14 pt-4">
          {!loading && !errorMsg && purchasedScene && sceneMeta && (
            <motion.button
              type="button"
              whileTap={tap}
              onClick={() => {
                stopPoller();
                onEnterUnlockedScene(purchasedScene);
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#2A4D50] bg-[#2A4D50] px-4 text-xs font-semibold text-[#FAF5EB] transition hover:opacity-90"
            >
              立即进入{sceneMeta.name}
            </motion.button>
          )}
          {!loading && !errorMsg && stageId && onOpenUnlockedExporter && (
            <motion.button
              type="button"
              whileTap={tap}
              onClick={() => {
                stopPoller();
                onOpenUnlockedExporter(stageId);
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#2A4D50] bg-[#2A4D50] px-4 text-xs font-semibold text-[#FAF5EB] transition hover:opacity-90"
            >
              立即查看并导出精装画卷
            </motion.button>
          )}
          <button
            type="button"
            onClick={handleReturnHome}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[#8C6545] bg-[#FAF5EB] px-4 text-xs font-medium text-[#3D2F26] transition hover:bg-[#F3EDE2]"
          >
            返回洞屋
          </button>
        </div>
      </main>
    </div>
  );
}
