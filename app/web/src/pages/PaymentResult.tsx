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

function formatTradeStatusLabel(status: string): string {
  switch (status) {
    case 'TRADE_SUCCESS':
    case 'TRADE_FINISHED':
      return '支付成功';
    case 'WAIT_BUYER_PAY':
      return '等待付款';
    case 'TRADE_CLOSED':
      return '交易关闭';
    default:
      return status;
  }
}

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
    <div className="paper-grain flex min-h-[100dvh] items-center justify-center px-3 py-6 text-ink sm:px-5 sm:py-10">
      <main className="modal-surface w-full max-w-[420px] overflow-hidden bg-elevated">
        {/* Receipt Masthead */}
        <header className="flex items-center justify-between gap-3 border-b border-dashed border-soft px-5 pt-5 pb-4">
          <div className="min-w-0">
            <p className="text-[11px] tracking-[0.12em] text-[#6C6156]">SNACKSNAKE · 凭证回执</p>
            <h1 className="font-storybook mt-1 text-[19px] font-semibold text-ink">订单回执</h1>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-[11px] font-medium text-ink">
            <span
              aria-hidden="true"
              className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#1677FF] text-[10px] font-bold text-white"
            >
              支
            </span>
            <span>支付宝</span>
          </span>
        </header>

        {/* Open Receipt Body (zero nested bordered boxes) */}
        <div className="px-5 py-5">
          {!activeTradeNo ? (
            <div>
              <div>
                <p className="font-storybook text-[15px] font-semibold text-ink">
                  缺少订单号，无法直接确认付款结果
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6C6156]">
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
                  className="-mx-5 mt-4 border-y border-[#B68D65]/28 bg-[#FAF1E1]/85 px-5 py-4 text-xs text-[#4A3828]"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[11px] font-medium text-[#6B5440]">检测到本机最近待核验订单</p>
                    {formatCreatedTime(localPendingOrder.createdAt) && (
                      <span className="shrink-0 text-[11px] text-[#6B5440] tabular-nums">
                        {formatCreatedTime(localPendingOrder.createdAt)}
                      </span>
                    )}
                  </div>
                  <p className="font-storybook mt-1 text-[15px] font-semibold text-ink">
                    {formatPendingOrderLabel(localPendingOrder)}
                  </p>
                  <p className="mt-1 break-all font-mono text-[11px] text-[#5C4E41] select-all">
                    {localPendingOrder.outTradeNo}
                  </p>
                  <motion.button
                    type="button"
                    whileTap={tap}
                    onClick={() => startLookup(localPendingOrder.outTradeNo)}
                    className="tactile-press mt-3.5 inline-flex min-h-[46px] w-full items-center justify-center rounded-2xl bg-[#8F382E] px-4 text-sm font-semibold text-[#FFFDF9] shadow-xs hover:bg-[#7A2F26]"
                  >
                    核验本机最近订单
                  </motion.button>
                </motion.section>
              )}

              <form
                onSubmit={handleManualSubmit}
                noValidate
                className={localPendingOrder ? 'mt-5' : 'mt-5 border-t border-soft pt-4'}
              >
                <label
                  htmlFor="manual-out-trade-no"
                  className="block text-xs font-semibold text-ink"
                >
                  手动输入商户订单号核验
                </label>
                <p id="manual-out-trade-no-hint" className="mt-1 text-[11.5px] leading-relaxed text-[#6C6156] text-pretty">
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
                  placeholder="例如 SS202612260001…"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={64}
                  aria-describedby="manual-out-trade-no-hint"
                  aria-invalid={Boolean(inputError)}
                  className="mt-2.5 min-h-[44px] w-full rounded-xl border border-[#8C6545]/45 bg-paper px-3.5 py-2 font-mono text-base text-ink placeholder:text-[#9A8C7D] focus:border-[#4A3F35] focus:outline-none sm:text-sm"
                />
                {inputError && (
                  <p role="alert" className="mt-1.5 text-xs text-[#8F382E]">
                    {inputError}
                  </p>
                )}
                <motion.button
                  type="submit"
                  whileTap={tap}
                  className="tactile-press mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#4A3F35]/35 bg-[#FFFDF9] px-4 text-xs font-semibold text-ink shadow-2xs hover:bg-surface"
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
              className="py-2"
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#B68D65] motion-safe:animate-pulse"
                />
                <p className="font-storybook text-[15px] font-semibold text-ink">正在核验订单</p>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#6C6156]">
                正在向服务端确认订单{' '}
                <span className="break-all font-mono text-ink">{activeTradeNo}</span>…
              </p>
            </motion.div>
          ) : errorMsg || payment?.kind === 'unconfirmed' ? (
            <motion.div
              variants={statusVariants}
              initial="initial"
              animate="animate"
              role="alert"
            >
              <div className="border-l-2 border-[#8F382E] pl-3.5">
                <p className="font-storybook text-[15px] font-semibold text-[#8F382E]">
                  暂未确认支付结果
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink">
                  {errorMsg || '请保留订单号，稍后重新查询。'}
                </p>
                <p className="mt-2 break-all font-mono text-[11px] text-[#6C6156] select-all">
                  {activeTradeNo}
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <motion.button
                  type="button"
                  whileTap={tap}
                  onClick={retry}
                  className="tactile-press inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#8F382E] px-4 text-xs font-semibold text-[#FFFDF9] hover:bg-[#7A2F26]"
                >
                  重新查询订单状态
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={tap}
                  onClick={backToLookupForm}
                  className="tactile-press inline-flex min-h-[44px] items-center justify-center rounded-xl border border-soft bg-surface px-3.5 text-xs font-medium text-ink hover:bg-[#EDE4D4]"
                >
                  核验其他订单号
                </motion.button>
              </div>
            </motion.div>
          ) : payment?.kind === 'unbound' || payment?.kind === 'missingStage' || awaitingSave ? (
            <motion.div
              variants={statusVariants}
              initial="initial"
              animate="animate"
              role="alert"
            >
              <div className="border-l-2 border-[#B68D65] pl-3.5">
                <p className="font-storybook text-[15px] font-semibold text-ink">
                  {awaitingSave ? '付款已核验，本机未能保存解锁信息' : '付款已核验，画卷尚未解锁'}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5A4635]">
                  {payment?.kind === 'missingStage'
                    ? '本机找不到对应阶段。请在保留该阶段记录的原浏览器中打开此页。'
                    : payment?.kind === 'unbound'
                      ? '暂时无法确认订单对应的蜕皮阶段。'
                      : storageError}
                  请保留订单号，稍后重新查询，无需重复付款。
                </p>
                <p className="mt-2 break-all font-mono text-[11px] text-[#6C6156] select-all">
                  {activeTradeNo}
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={tap}
                onClick={retry}
                className="tactile-press mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-soft bg-surface px-4 text-xs font-semibold text-ink hover:bg-[#EDE4D4]"
              >
                重新查询订单状态
              </motion.button>
            </motion.div>
          ) : result && (purchasedScene || stageId) ? (
            <motion.div
              variants={confirmVariants}
              initial="initial"
              animate="animate"
              role="status"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A4D50]">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#EEF5F3] text-[11px] font-bold text-[#2A4D50]"
                    >
                      ✓
                    </span>
                    <span>已核验付款成功</span>
                  </p>
                  <p className="font-storybook mt-2 text-[18px] font-semibold text-ink">
                    {sceneMeta?.name ?? '精装水彩回忆画卷'}已解锁
                  </p>
                </div>
                <span className="font-storybook shrink-0 pt-0.5 text-[24px] leading-none font-bold text-[#2A4D50] tabular-nums">
                  ¥{result.order.totalAmount}
                </span>
              </div>

              {stageId && (
                <p className="mt-2 text-xs leading-relaxed text-[#6C6156]">
                  在「蜕皮纪念册」可导出本阶段的私藏版、分享版画卷和 3 套明信片。
                </p>
              )}

              <dl className="mt-4 divide-y divide-soft border-t border-dashed border-soft pt-1 text-xs">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5">
                  <dt className="shrink-0 text-[#6C6156]">商户订单号</dt>
                  <dd className="break-all text-right font-mono text-[11.5px] text-ink select-all">
                    {result.order.outTradeNo}
                  </dd>
                </div>
                {result.order.alipayTradeNo && (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5">
                    <dt className="shrink-0 text-[#6C6156]">支付宝交易号</dt>
                    <dd className="break-all text-right font-mono text-[11.5px] text-ink select-all">
                      {result.order.alipayTradeNo}
                    </dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-3 py-2.5">
                  <dt className="shrink-0 text-[#6C6156]">支付金额</dt>
                  <dd className="font-mono text-ink tabular-nums">¥{result.order.totalAmount}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 py-2.5 last:pb-0">
                  <dt className="shrink-0 text-[#6C6156]">交易状态</dt>
                  <dd className="font-medium text-[#2A4D50]">
                    {formatTradeStatusLabel(result.tradeStatus)}
                  </dd>
                </div>
              </dl>
            </motion.div>
          ) : payment?.kind === 'refunded' || payment?.kind === 'closed' ? (
            <motion.div variants={statusVariants} initial="initial" animate="animate">
              <div className="border-l-2 border-[#B68D65]/75 pl-3.5">
                <p className="font-storybook text-[15px] font-semibold text-ink">
                  {payment.kind === 'refunded' ? '此订单已退款。' : '此订单已关闭。'}
                </p>
                <p className="mt-1.5 break-all font-mono text-[11px] text-[#6C6156] select-all">
                  {activeTradeNo}
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={tap}
                onClick={backToLookupForm}
                className="tactile-press mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-soft bg-surface px-4 text-xs font-semibold text-ink hover:bg-[#EDE4D4]"
              >
                核验其他订单号
              </motion.button>
            </motion.div>
          ) : (
            <motion.div variants={statusVariants} initial="initial" animate="animate">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FAF1E1]"
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-[#A86927] motion-safe:animate-pulse" />
                </span>
                <p className="font-storybook text-[16px] font-semibold text-ink">等待付款</p>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#5A4635] text-pretty" role="status">
                {renderPollingHint()}
              </p>
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-dashed border-soft pt-3 text-xs">
                <span className="shrink-0 text-[#6C6156]">商户订单号</span>
                <span className="break-all text-right font-mono text-[11.5px] text-ink select-all">
                  {activeTradeNo}
                </span>
              </div>
              <motion.button
                type="button"
                whileTap={tap}
                onClick={manualRefreshPending}
                className="tactile-press mt-4 inline-flex min-h-[46px] w-full items-center justify-center rounded-2xl bg-[#4A3F35] px-4 text-sm font-semibold text-[#FFFDF9] shadow-xs hover:bg-[#3A3129]"
              >
                刷新查询结果
              </motion.button>
            </motion.div>
          )}
        </div>

        {/* Receipt Footer (aligned with PaywallModal / ScenePaywallModal) */}
        <footer className="border-t border-soft bg-surface px-5 py-3.5">
          {!loading && !errorMsg && purchasedScene && sceneMeta ? (
            <div className="flex flex-col gap-2">
              <motion.button
                type="button"
                whileTap={tap}
                onClick={() => {
                  stopPoller();
                  onEnterUnlockedScene(purchasedScene);
                }}
                className="tactile-press inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#2A4D50] px-4 text-sm font-semibold text-[#FFFDF9] shadow-xs hover:bg-[#223E40]"
              >
                立即进入{sceneMeta.name}
              </motion.button>
              <motion.button
                type="button"
                whileTap={tap}
                onClick={handleReturnHome}
                className="tactile-press inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 text-xs font-medium text-[#5A4E43] hover:bg-[#EDE4D4]/70 hover:text-ink"
              >
                返回洞屋
              </motion.button>
            </div>
          ) : !loading && !errorMsg && stageId && onOpenUnlockedExporter ? (
            <div className="flex flex-col gap-2">
              <motion.button
                type="button"
                whileTap={tap}
                onClick={() => {
                  stopPoller();
                  onOpenUnlockedExporter(stageId);
                }}
                className="tactile-press inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#2A4D50] px-4 text-sm font-semibold text-[#FFFDF9] shadow-xs hover:bg-[#223E43]"
              >
                立即查看并导出精装画卷
              </motion.button>
              <motion.button
                type="button"
                whileTap={tap}
                onClick={handleReturnHome}
                className="tactile-press inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 text-xs font-medium text-[#5A4E43] hover:bg-[#EDE4D4]/70 hover:text-ink"
              >
                返回洞屋
              </motion.button>
            </div>
          ) : (
            <motion.button
              type="button"
              whileTap={tap}
              onClick={handleReturnHome}
              className="tactile-press inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 text-xs font-medium text-[#5A4E43] hover:bg-[#EDE4D4]/70 hover:text-ink"
            >
              返回洞屋
            </motion.button>
          )}
        </footer>
      </main>
    </div>
  );
}
