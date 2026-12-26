import { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { HealthResponse, JournalEntry, MoltStage, OrderRecord } from '../types/domain';
import { useRestrainedMotion } from '../lib/motion';
import { formatPendingOrderLabel } from '../lib/pendingOrder';
import { summarizeStageKeepsake } from '../lib/share';
import type { ExporterTab } from './ShareCardExporter';
import { KeepsakeMiniFanPreview } from './KeepsakeVisuals';
import {
  PENDING_ORDER_BANNER_TITLE,
  POST_PAYMENT_GUIDE,
  usePaymentCheckout,
} from './usePaymentCheckout';

export interface PaywallModalProps {
  stage: MoltStage;
  entries: JournalEntry[];
  snakeName: string;
  onPreviewKeepsake: (stage: MoltStage, tab: ExporterTab) => void;
  payMode: HealthResponse['payMode'] | 'offline';
  monthlyPassInterested: boolean;
  onRegisterMonthlyInterest: () => void;
  onClose: () => void;
  onRetryHealth?: () => Promise<HealthResponse['payMode'] | 'offline'>;
  isDemoMode?: boolean;
  onPendingOrderChange?: () => void;
  onVerifyPendingOrder?: (outTradeNo: string) => void;
  onUnlockedOrder?: (order: OrderRecord) => boolean | Promise<boolean>;
}

export function PaywallModal({
  stage,
  entries,
  snakeName,
  onPreviewKeepsake,
  payMode,
  monthlyPassInterested,
  onRegisterMonthlyInterest,
  onClose,
  onRetryHealth,
  isDemoMode = false,
  onPendingOrderChange,
  onVerifyPendingOrder,
  onUnlockedOrder,
}: PaywallModalProps) {
  const { backdropVariants, panelVariants, statusVariants, confirmVariants, tap } =
    useRestrainedMotion();
  const panelRef = useRef<HTMLDivElement | null>(null);

  const target = useMemo(
    () => ({
      sku: 'stage_keepsake_scroll' as const,
      stageId: stage.id,
      stageIndex: stage.index,
    }),
    [stage.id, stage.index],
  );

  const {
    effectivePayMode,
    disclosure,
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
  } = usePaymentCheckout({
    target,
    payMode,
    isDemoMode,
    onRetryHealth,
    onPendingOrderChange,
    onVerifyPendingOrder,
    onUnlockedOrder,
  });

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        event.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose, submitting]);

  const { stageEntriesCount, totalFruits } = summarizeStageKeepsake(stage, entries);
  const isUnlocked =
    (!submitting && pendingNotice?.kind === 'unlocked') || Boolean(stage.premiumScrollUnlocked);
  const hasActivePending = !submitting && !isUnlocked && Boolean(pendingOrder);
  const isOffline = !isUnlocked && effectivePayMode === 'offline';

  const badgeToneClass =
    disclosure.tone === 'sandbox'
      ? 'border-[#B68D65]/60 bg-[#FAF1E1] text-[#6B4E34]'
      : disclosure.tone === 'production'
        ? 'border-[#4F7E7B]/45 bg-[#EEF5F3] text-[#2A4D50]'
        : disclosure.tone === 'offline'
          ? 'border-[#8F382E]/35 bg-[#FFF5F4] text-[#8F382E]'
          : 'border-soft bg-elevated text-[#6C6156]';

  return (
    <motion.div
      variants={backdropVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241C16]/72 p-3 sm:p-5"
      style={{
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="精装回忆画卷商品与支付宝收款页"
    >
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        variants={panelVariants}
        className="modal-surface flex max-h-[90dvh] w-full max-w-[420px] flex-col overflow-hidden bg-elevated outline-none"
      >
        {/* Segment 1: Light Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 px-5 pt-4 pb-2">
          <h2 className="font-storybook truncate text-[17px] font-semibold text-ink">
            第 {stage.index} 阶段 · 精装水彩回忆画卷
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="tactile-press inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#6C6156] hover:bg-surface hover:text-ink"
          >
            <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" aria-hidden="true">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>

        {/* Segment 2: Clean Open Body (zero nested bento cards) */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 pt-1 pb-6">
          {/* Pending order / bfcache recovery banner */}
          <AnimatePresence mode="wait">
            {isUnlocked ? (
              <motion.section
                key="unlocked-notice"
                variants={confirmVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="status"
                className="rounded-2xl bg-[#EEF5F3] px-4 py-3.5 text-xs text-[#2A4D50]"
              >
                <p className="font-storybook flex items-center gap-1.5 text-sm font-semibold">
                  <span aria-hidden="true">✓</span>
                  <span>
                    {pendingNotice?.kind === 'unlocked'
                      ? pendingNotice.message
                      : '本阶段精装水彩回忆画卷已解锁。'}
                  </span>
                </p>
                {(pendingNotice?.kind === 'unlocked' ? pendingNotice.outTradeNo : stage.unlockedOrderNo) && (
                  <p className="mt-1.5 font-mono text-[11px] text-[#3D5A5C] select-all">
                    订单号：
                    {pendingNotice?.kind === 'unlocked'
                      ? pendingNotice.outTradeNo
                      : stage.unlockedOrderNo}
                  </p>
                )}
              </motion.section>
            ) : hasActivePending && pendingOrder ? (
              <motion.section
                key={`pending-${pendingOrder.outTradeNo}`}
                variants={statusVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="status"
                className="rounded-2xl bg-[#FAF1E1] p-4 text-xs text-[#4A3828]"
              >
                <p className="font-semibold text-[#2F2923]">{PENDING_ORDER_BANNER_TITLE}</p>
                <p className="mt-1 text-xs text-[#5A4635]">
                  {formatPendingOrderLabel(pendingOrder)}
                </p>
                <p className="mt-1 overflow-x-auto whitespace-nowrap font-mono text-[11px] text-[#6B5440] select-all">
                  {pendingOrder.outTradeNo}
                </p>
                {checkingPending && (
                  <p className="mt-1.5 text-[11px] text-[#6B5440]">正在自动查询订单状态…</p>
                )}
                {!checkingPending && pendingNotice?.kind === 'save_failed' && (
                  <p className="mt-1.5 text-[11px] text-[#8F382E]">{pendingNotice.message}</p>
                )}
                <motion.button
                  type="button"
                  whileTap={tap}
                  onClick={() => verifyPendingOrder(pendingOrder.outTradeNo)}
                  className="tactile-press mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#8F382E] px-4 text-xs font-semibold text-[#FFFDF9] shadow-2xs hover:bg-[#7A2F26]"
                >
                  立即核验订单
                </motion.button>
              </motion.section>
            ) : !submitting &&
              (pendingNotice?.kind === 'closed' || pendingNotice?.kind === 'refunded') ? (
              <motion.p
                key={`settled-${pendingNotice.outTradeNo}`}
                variants={statusVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="status"
                className="rounded-2xl bg-surface px-3.5 py-2.5 text-xs text-[#6C6156]"
              >
                {pendingNotice.message}
              </motion.p>
            ) : null}
          </AnimatePresence>

          {/* Single Hero Folio */}
          <div className="relative">
            <KeepsakeMiniFanPreview
              stage={stage}
              snakeName={snakeName}
              entriesCount={stageEntriesCount}
              totalFruits={totalFruits}
              variant="hero"
            />
          </div>

          {/* Price (or Unlocked Badge) + Direct Preview Link */}
          <div className="flex items-center justify-between gap-3">
            {isUnlocked ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF5F3] px-3 py-1 text-xs font-semibold text-[#2A4D50]">
                <span aria-hidden="true">✓</span>
                <span>已买断解锁 · 随时重导</span>
              </span>
            ) : (
              <div className="flex items-baseline gap-2">
                <span className="font-storybook text-[26px] leading-none font-bold text-[#8F382E] tabular-nums">
                  ¥9.90
                </span>
                <span className="text-xs text-[#6C6156]">单阶段买断 · 无续费</span>
              </div>
            )}
            <button
              type="button"
              disabled={submitting}
              onClick={() => onPreviewKeepsake(stage, 'premium_scroll')}
              className="tactile-press inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[#5A4635] underline decoration-[#B68D65]/70 underline-offset-4 hover:bg-surface hover:text-ink disabled:opacity-55"
            >
              {isUnlocked ? '前往导出画卷' : '预览完整画卷'}
            </button>
          </div>

          {/* 3 Airy Borderless Value Lines */}
          <ul className="space-y-2.5 border-t border-soft pt-3.5 text-[13px] text-ink">
            <li className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className={`text-xs font-semibold ${isUnlocked ? 'text-[#2A4D50]' : 'text-[#8F382E]'}`}
              >
                ✓
              </span>
              <span>2x 高清长卷（私藏版 + 留白分享版）</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className={`text-xs font-semibold ${isUnlocked ? 'text-[#2A4D50]' : 'text-[#8F382E]'}`}
              >
                ✓
              </span>
              <span>3 套明信片 + 9:16 竖屏色票海报</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className={`text-xs font-semibold ${isUnlocked ? 'text-[#2A4D50]' : 'text-[#8F382E]'}`}
              >
                ✓
              </span>
              <span>本阶段随时重导，日记原文永久免费</span>
            </li>
          </ul>

          {/* Quiet Borderless Monthly Pass Interest Disclosure */}
          <details className="group pt-0.5 text-xs text-[#6C6156]">
            <summary className="tactile-press inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1 rounded-xl px-1 text-xs text-[#6C6156] hover:text-ink [&::-webkit-details-marker]:hidden">
              <span>筹备中的陪伴月卡（¥19/月）</span>
              <span className="text-[11px] text-[#5A4635] group-open:hidden">
                · {monthlyPassInterested ? '已登记 ✓' : '了解详情'}
              </span>
              <span className="hidden text-[11px] text-[#5A4635] group-open:inline">· 收起</span>
              <svg
                viewBox="0 0 12 12"
                className="h-3 w-3 shrink-0 text-[#6C6156] transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2.5 4.5 6 8l3.5-3.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </summary>
            <div className="mt-1 flex items-center justify-between gap-3 rounded-xl bg-surface px-3.5 py-2.5">
              <p className="text-xs leading-relaxed text-[#5A4E43] text-pretty">
                计划含季节布置、街机外壳与当期画卷，当前仅登记不扣费。
              </p>
              <button
                type="button"
                disabled={monthlyPassInterested}
                onClick={onRegisterMonthlyInterest}
                className="tactile-press inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-soft bg-elevated px-3 text-xs font-medium text-ink hover:bg-warm disabled:border-[#4F7E7B] disabled:bg-[#E7F0EE] disabled:text-[#2A4D50]"
              >
                {monthlyPassInterested ? '已登记 ✓' : '登记意向'}
              </button>
            </div>
          </details>
        </div>

        {/* Segment 3: Fixed Sticky Footer (adapts cleanly to Unlocked / Offline / Pending / Ready) */}
        <footer className="shrink-0 border-t border-soft bg-surface px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          {isUnlocked ? (
            <>
              <motion.button
                type="button"
                whileTap={tap}
                onClick={() =>
                  pendingNotice?.kind === 'unlocked' && pendingNotice.sku !== 'stage_keepsake_scroll'
                    ? onClose()
                    : onPreviewKeepsake(stage, 'premium_scroll')
                }
                className="tactile-press inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#2A4D50] px-4 text-sm font-semibold text-[#FFFDF9] shadow-xs hover:bg-[#223E40]"
              >
                {pendingNotice?.kind === 'unlocked' && pendingNotice.sku !== 'stage_keepsake_scroll'
                  ? '知道了'
                  : '查看并导出精装画卷'}
              </motion.button>
              <p className="mt-2 text-center text-[11.5px] leading-relaxed text-[#6C6156] text-balance">
                权益已保存在本机，随时可重导，无需重复付款。
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#1677FF] text-[11px] font-bold text-white"
                  >
                    支
                  </span>
                  <span className="text-xs font-medium text-ink">支付宝网页支付</span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeToneClass}`}
                  >
                    {disclosure.badge}
                  </span>
                </div>
              </div>

              {isOffline ? (
                <>
                  <p
                    role={healthRetryError ? 'alert' : 'status'}
                    className={`mt-2 text-xs leading-relaxed text-pretty ${
                      healthRetryError ? 'text-[#8F382E]' : 'text-[#6C6156]'
                    }`}
                  >
                    {healthRetryError || disclosure.subtitle}
                  </p>
                  <motion.button
                    type="button"
                    disabled={retryingHealth}
                    whileTap={retryingHealth ? undefined : tap}
                    onClick={() => void retryHealth()}
                    className="tactile-press mt-2.5 inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#8F382E] px-4 text-sm font-semibold text-[#FFFDF9] shadow-xs hover:bg-[#7A2F26] disabled:cursor-not-allowed disabled:bg-[#DDD3C5] disabled:text-[#5E5247]"
                  >
                    {retryingHealth ? '正在检测连接…' : '重新检测连接'}
                  </motion.button>
                </>
              ) : (
                <>
                  {errorMsg && (
                    <p
                      className="mt-2 border-l-2 border-[#8F382E] pl-2.5 text-xs leading-relaxed text-[#8F382E]"
                      role="alert"
                    >
                      {errorMsg}
                    </p>
                  )}

                  <motion.button
                    type="button"
                    disabled={submitting || retryingHealth || !isAlipayReady}
                    whileTap={submitting || retryingHealth || !isAlipayReady ? undefined : tap}
                    onClick={() => void handlePayWithAlipay()}
                    className={`tactile-press mt-2.5 inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-transparent disabled:bg-[#DDD3C5] disabled:text-[#5E5247] ${
                      hasActivePending
                        ? 'border border-[#8F382E]/55 bg-[#FFFDF9] text-[#8F382E] hover:bg-[#FBF0ED]'
                        : 'bg-[#8F382E] text-[#FFFDF9] shadow-xs hover:bg-[#7A2F26]'
                    }`}
                  >
                    {submitting
                      ? '正在前往支付宝…'
                      : retryingHealth
                        ? '正在检测连接…'
                        : isAlipayReady
                          ? hasActivePending
                            ? '如未付款，重新发起支付宝支付 ¥9.90'
                            : '支付宝支付 ¥9.90'
                          : '支付宝暂不可用'}
                  </motion.button>

                  <p className="mt-2 text-center text-[11.5px] leading-relaxed text-[#6C6156] text-balance">
                    {isAlipayReady ? POST_PAYMENT_GUIDE : disclosure.subtitle}
                  </p>
                </>
              )}
            </>
          )}
        </footer>

        {/* Hidden form mount for Alipay pageExec POST submission */}
        <div ref={formHostRef} className="hidden" aria-hidden="true" />
      </motion.div>
    </motion.div>
  );
}
