import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useRestrainedMotion } from '../lib/motion';
import { formatPendingOrderLabel } from '../lib/pendingOrder';
import { SCENE_META } from '../lib/scenes';
import type { HealthResponse, OrderRecord } from '../types/domain';
import { GreenhouseBackdrop } from './GreenhouseBackdrop';
import {
  PENDING_ORDER_BANNER_TITLE,
  POST_PAYMENT_GUIDE,
  usePaymentCheckout,
} from './usePaymentCheckout';

export interface ScenePaywallModalProps {
  payMode: HealthResponse['payMode'] | 'offline';
  onClose: () => void;
  onRetryHealth?: () => Promise<HealthResponse['payMode'] | 'offline'>;
  isDemoMode?: boolean;
  onPendingOrderChange?: () => void;
  onVerifyPendingOrder?: (outTradeNo: string) => void;
  onUnlockedOrder?: (order: OrderRecord) => boolean | Promise<boolean>;
}

export function ScenePaywallModal({
  payMode,
  onClose,
  onRetryHealth,
  isDemoMode = false,
  onPendingOrderChange,
  onVerifyPendingOrder,
  onUnlockedOrder,
}: ScenePaywallModalProps) {
  const { backdropVariants, panelVariants, statusVariants, confirmVariants, tap } =
    useRestrainedMotion();
  const { id, sku, name, priceYuan, highlights } = SCENE_META.greenhouse;

  const target = useMemo(
    () => ({
      sku,
      sceneId: id,
    }),
    [id, sku],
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
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const badgeToneClass =
    disclosure.tone === 'sandbox'
      ? 'border-[#B68D65]/60 bg-[#FAF1E1] text-[#6B4E34]'
      : disclosure.tone === 'production'
        ? 'border-[#4F7E7B]/45 bg-[#EEF5F3] text-[#2A4D50]'
        : disclosure.tone === 'offline'
          ? 'border-[#8F382E]/35 bg-[#FFF5F4] text-[#8F382E]'
          : 'border-soft bg-elevated text-muted';

  return (
    <motion.div
      variants={backdropVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scene-paywall-title"
    >
      <motion.div
        variants={panelVariants}
        className="modal-surface parchment-note flex max-h-[90dvh] w-full max-w-[440px] flex-col overflow-hidden"
      >
        <header className="flex items-center justify-between gap-3 border-b border-soft bg-surface/95 px-5 py-3">
          <div className="min-w-0">
            <p className="text-[10px] tracking-wider text-muted">SNACKSNAKE · 场景扩展</p>
            <h2
              id="scene-paywall-title"
              className="font-storybook truncate text-base font-semibold text-ink"
            >
              {name}
            </h2>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="paper-tag-btn inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center bg-elevated px-3.5 text-xs font-medium text-ink transition hover:bg-surface"
          >
            关闭
          </button>
        </header>

        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
          {/* Pending order / bfcache recovery banner */}
          <AnimatePresence mode="wait">
            {!submitting && pendingNotice?.kind === 'unlocked' ? (
              <motion.section
                key="scene-unlocked-notice"
                variants={confirmVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="status"
                className="rounded-2xl border border-[#4F7E7B]/50 bg-[#EEF5F3] p-3.5 text-xs text-[#2A4D50]"
              >
                <p className="font-storybook text-sm font-semibold">{pendingNotice.message}</p>
                <p className="mt-1 break-all font-mono text-[11px] text-[#3D5A5C]">
                  订单号：{pendingNotice.outTradeNo}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-2.5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2A4D50] px-4 text-xs font-semibold text-[#FFFDF9] transition hover:opacity-90"
                >
                  返回查看已解锁场景
                </button>
              </motion.section>
            ) : !submitting && pendingOrder ? (
              <motion.section
                key={`scene-pending-${pendingOrder.outTradeNo}`}
                variants={statusVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="status"
                className="rounded-2xl border border-[#B68D65]/75 bg-[#FAF1E1] p-3.5 text-xs text-[#4A3828]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-[#2F2923]">{PENDING_ORDER_BANNER_TITLE}</p>
                    <p className="mt-1 text-[11px] text-[#6B5440]">
                      {formatPendingOrderLabel(pendingOrder)} ·{' '}
                      <span className="break-all font-mono">{pendingOrder.outTradeNo}</span>
                    </p>
                    {checkingPending && (
                      <p className="mt-1 text-[11px] text-[#7A614A]">正在自动查询订单状态…</p>
                    )}
                    {!checkingPending && pendingNotice?.kind === 'save_failed' && (
                      <p className="mt-1 text-[11px] text-[#8F382E]">{pendingNotice.message}</p>
                    )}
                  </div>
                  <motion.button
                    type="button"
                    whileTap={tap}
                    onClick={() => verifyPendingOrder(pendingOrder.outTradeNo)}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[#4A3828]/40 bg-[#FFFDF9] px-3.5 text-xs font-semibold text-[#2F2923] transition hover:bg-surface"
                  >
                    立即核验订单
                  </motion.button>
                </div>
              </motion.section>
            ) : !submitting &&
              (pendingNotice?.kind === 'closed' || pendingNotice?.kind === 'refunded') ? (
              <motion.p
                key={`scene-settled-${pendingNotice.outTradeNo}`}
                variants={statusVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="status"
                className="rounded-2xl border border-soft bg-surface px-3.5 py-2.5 text-xs text-muted"
              >
                {pendingNotice.message}
              </motion.p>
            ) : null}
          </AnimatePresence>

          <section className="rounded-2xl border border-soft bg-elevated p-3.5 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-surface px-2.5 py-0.5 text-[10px] font-medium text-[#5A4635]">
                  单次买断 · 永久使用
                </span>
                <p className="mt-1 text-xs font-medium text-[#5A4635]">温室扩展包 · 无自动续费</p>
              </div>
              <p className="font-storybook shrink-0 text-xl font-bold text-[#8F382E]">
                ¥{priceYuan}
              </p>
            </div>
            <figure className="relative mx-auto mt-2.5 aspect-[3/4] w-full max-w-[160px] overflow-hidden rounded-2xl border border-soft">
              <GreenhouseBackdrop />
            </figure>
            <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink">
              {highlights.map((highlight) => (
                <li key={highlight}>{highlight}</li>
              ))}
            </ul>
          </section>

          {/* Unified Alipay Payment Method Box */}
          <section className="rounded-2xl border border-[#B68D65]/60 bg-surface p-3.5">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1677FF] text-xs font-bold text-white shadow-xs"
              >
                支
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-semibold text-ink">支付宝网页支付</p>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${badgeToneClass}`}
                  >
                    {disclosure.badge}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">{disclosure.subtitle}</p>
              </div>
            </div>

            {effectivePayMode === 'offline' && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#8F382E]/25 bg-[#FFF5F4] px-3 py-2.5">
                <p className="min-w-0 flex-1 text-[11px] leading-snug text-[#8F382E]">
                  {retryingHealth
                    ? '正在重试连接支付服务…'
                    : healthRetryError || '未连上支付服务，点击重试连接。'}
                </p>
                <button
                  type="button"
                  disabled={retryingHealth}
                  onClick={() => void retryHealth()}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[#8F382E]/50 bg-[#FFFDF9] px-3.5 text-xs font-semibold text-[#8F382E] transition hover:bg-[#8F382E] hover:text-[#FFFDF9] disabled:opacity-55"
                >
                  {retryingHealth ? '检测中…' : '重新检测连接'}
                </button>
              </div>
            )}

            {errorMsg && (
              <p
                role="alert"
                className="mt-2.5 rounded-xl border border-[#8F382E]/30 bg-[#FFF5F4] px-3 py-2 text-xs text-[#8F382E]"
              >
                {errorMsg}
              </p>
            )}

            <motion.button
              type="button"
              disabled={submitting || retryingHealth || !isAlipayReady}
              whileTap={submitting || retryingHealth || !isAlipayReady ? undefined : tap}
              onClick={() => void handlePayWithAlipay()}
              className="mt-3 inline-flex min-h-[46px] w-full items-center justify-center rounded-2xl bg-[#8F382E] px-4 py-2.5 text-xs font-semibold text-[#FFFDF9] shadow-xs transition hover:bg-[#7A2F26] disabled:cursor-not-allowed disabled:bg-[#DDD3C5] disabled:text-[#6E6054]"
            >
              {submitting
                ? '正在前往支付宝收银台…'
                : retryingHealth
                  ? '正在检测支付服务…'
                  : isAlipayReady
                    ? `支付宝支付 ¥${priceYuan} · 解锁场景`
                    : effectivePayMode === 'offline'
                      ? '支付服务暂未连接'
                      : '支付宝暂不可用'}
            </motion.button>

            <p className="mt-2.5 text-[11px] leading-relaxed text-muted">{POST_PAYMENT_GUIDE}</p>
          </section>

          <p className="text-center text-[11px] leading-relaxed text-muted">
            洞屋、小院、日记、基础分享卡、呼吸练习、街机和危机求助永久免费。可免费查看、删除或导出原文。
          </p>
        </div>

        <div ref={formHostRef} className="hidden" aria-hidden="true" />
      </motion.div>
    </motion.div>
  );
}
