import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { HealthResponse, JournalEntry, MoltStage, OrderRecord } from '../types/domain';
import { FRUIT_META } from '../game/palettes';
import { useRestrainedMotion } from '../lib/motion';
import { formatPendingOrderLabel } from '../lib/pendingOrder';
import { summarizeStageKeepsake } from '../lib/share';
import type { ExporterTab } from './ShareCardExporter';
import { FruitIcon } from './EmotionApple';
import {
  PENDING_ORDER_BANNER_TITLE,
  POST_PAYMENT_GUIDE,
  usePaymentCheckout,
} from './usePaymentCheckout';

const art = `${import.meta.env.BASE_URL}art/`;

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
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const dominantMeta = FRUIT_META[stage.dominantFruit];
  const { stageEntriesCount, totalFruits } = summarizeStageKeepsake(stage, entries);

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
      aria-label="精装回忆画卷商品与支付宝收款页"
    >
      <motion.div
        variants={panelVariants}
        className="modal-surface parchment-note flex max-h-[90dvh] w-full max-w-[480px] flex-col overflow-hidden"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-3 border-b border-soft bg-surface/95 px-5 py-3">
          <div className="min-w-0">
            <p className="text-[10px] tracking-wider text-muted">SNACKSNAKE · 情绪贪吃蛇</p>
            <h2 className="font-storybook truncate text-base font-semibold text-ink">
              精装水彩回忆画卷 · 商品与支付
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="paper-tag-btn inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center bg-elevated px-3.5 text-xs font-medium text-ink transition hover:bg-surface"
          >
            关闭
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Pending order / bfcache recovery banner */}
          <AnimatePresence mode="wait">
            {!submitting && pendingNotice?.kind === 'unlocked' ? (
              <motion.section
                key="unlocked-notice"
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
                  onClick={() =>
                    pendingNotice.sku === 'stage_keepsake_scroll'
                      ? onPreviewKeepsake(stage, 'premium_scroll')
                      : onClose()
                  }
                  className="mt-2.5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2A4D50] px-4 text-xs font-semibold text-[#FFFDF9] transition hover:opacity-90"
                >
                  {pendingNotice.sku === 'stage_keepsake_scroll' ? '查看并导出精装画卷' : '知道了'}
                </button>
              </motion.section>
            ) : !submitting && pendingOrder ? (
              <motion.section
                key={`pending-${pendingOrder.outTradeNo}`}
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
                key={`settled-${pendingNotice.outTradeNo}`}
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

          {/* Primary SKU Card (¥9.90) */}
          <section className="rounded-2xl border border-soft bg-elevated p-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-surface px-2.5 py-0.5 text-[10px] font-medium text-[#5A4635]">
                  单阶段买断 · 无自动续费
                </span>
                <h3 className="font-storybook mt-1.5 text-sm font-semibold text-ink">
                  第 {stage.index} 阶段精装水彩回忆画卷 & 3 套定制明信片
                </h3>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-storybook text-xl font-bold text-[#8F382E]">¥9.90</p>
                <p className="text-[10px] text-muted">/ 本阶段</p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border border-[#B68D65]/55 bg-surface p-2">
              <figure className="min-w-0 overflow-hidden rounded-lg border border-soft bg-elevated">
                <div className="relative h-25 overflow-hidden bg-surface">
                  <img
                    src={`${art}card4-keepsake-scroll-art.webp`}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                  <img
                    src={`${art}snake-${stage.dominantFruit}.webp`}
                    alt=""
                    className="absolute right-1 bottom-0 h-16 w-16 object-contain"
                  />
                  <span className="absolute top-1.5 left-1.5 rounded-sm bg-elevated px-1.5 py-0.5 font-mono text-[9px] text-ink">
                    NO. {String(stage.index).padStart(2, '0')}
                  </span>
                </div>
                <figcaption className="space-y-1 px-2 py-1.5">
                  <p className="font-storybook break-all text-[11px] font-semibold">
                    {snakeName || '小蛇'}的水彩长卷
                  </p>
                  <p className="flex flex-wrap items-center gap-x-1 text-[10px] text-muted">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: dominantMeta.moltColor }}
                    />
                    {totalFruits ? dominantMeta.moltLabel : '等待第一种颜色'}
                  </p>
                  <p className="text-[10px] text-muted">
                    {stageEntriesCount} 条记录 · {totalFruits} 颗苹果
                  </p>
                </figcaption>
              </figure>

              <div className="grid min-w-0 grid-cols-2 gap-1.5 text-center text-[10px] leading-tight text-ink">
                <figure className="col-span-2 overflow-hidden rounded-md border border-soft bg-elevated">
                  <img src={`${art}bg-attic-day.webp`} alt="" className="h-11 w-full object-cover" />
                  <figcaption className="px-0.5 py-1">复古洞屋窗景</figcaption>
                </figure>
                <figure className="overflow-hidden rounded-md border border-soft bg-elevated">
                  <div className="m-1 flex h-8 items-center justify-center rounded-sm border border-dashed border-[#B68D65] bg-surface">
                    <FruitIcon fruitType={stage.dominantFruit} className="h-5 w-5" />
                  </div>
                  <figcaption className="px-0.5 pb-1">手账切片</figcaption>
                </figure>
                <figure className="overflow-hidden rounded-md border border-soft bg-elevated">
                  <div
                    className="m-1 h-8 rounded-sm"
                    style={{ backgroundColor: dominantMeta.moltColor }}
                  />
                  <figcaption className="px-0.5 pb-1">极简色卡</figcaption>
                </figure>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => onPreviewKeepsake(stage, 'premium_scroll')}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#B68D65]/70 bg-elevated px-4 text-xs font-medium text-ink transition hover:bg-surface disabled:opacity-55"
            >
              预览完整画卷
            </button>

            <div className="mt-3 grid grid-cols-2 divide-x divide-[#8C6545]/25 rounded-2xl border border-[#B68D65]/50 bg-surface text-[11px] leading-relaxed text-ink">
              <section className="min-w-0 p-2.5">
                <h4 className="font-storybook font-semibold text-ink">永久免费</h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-3">
                  <li>日常记录与陪伴</li>
                  <li>原文查看、删除和 Markdown / JSON 导出</li>
                  <li>不含正文的轻分享卡</li>
                  <li>像素贪吃蛇</li>
                </ul>
              </section>
              <section className="min-w-0 p-2.5">
                <h4 className="font-storybook font-semibold text-[#8F382E]">本阶段精装 · ¥9.90</h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-3">
                  <li>2x 高清双版本水彩长卷（私藏版 + 分享版）</li>
                  <li>3 套定制明信片 PNG</li>
                  <li>纪念册精装书签印记</li>
                </ul>
              </section>
            </div>

            {/* Unified Alipay Payment Method Box */}
            <div className="mt-3.5 rounded-2xl border border-[#B68D65]/60 bg-surface p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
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
                    <p className="mt-0.5 text-[11px] leading-snug text-muted">
                      {disclosure.subtitle}
                    </p>
                  </div>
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
                  className="mt-2.5 rounded-xl border border-[#8F382E]/30 bg-[#FFF5F4] px-3 py-2 text-xs text-[#8F382E]"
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
                className="mt-3 inline-flex min-h-[46px] w-full items-center justify-center rounded-2xl bg-[#8F382E] px-4 py-2.5 text-xs font-semibold text-[#FFFDF9] shadow-xs transition hover:bg-[#7A2F26] disabled:cursor-not-allowed disabled:bg-[#DDD3C5] disabled:text-[#6E6054]"
              >
                {submitting
                  ? '正在前往支付宝收银台…'
                  : retryingHealth
                    ? '正在检测支付服务…'
                    : isAlipayReady
                      ? `支付宝支付 ¥9.90 · 解锁第 ${stage.index} 阶段精装套装`
                      : effectivePayMode === 'offline'
                        ? '支付服务暂未连接'
                        : '支付宝暂不可用'}
              </motion.button>

              <p className="mt-2.5 text-[11px] leading-relaxed text-muted">{POST_PAYMENT_GUIDE}</p>
            </div>
          </section>

          {/* Tier 2: Monthly Pass Interest Registration (No Auto-billing) */}
          <section className="rounded-2xl border border-soft bg-surface/85 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-storybook text-xs font-semibold text-ink">
                  SnackSnake 陪伴月卡（筹备中）
                </h3>
                <p className="mt-0.5 text-[11px] text-muted">计划 ¥19/月 · 仅登记意向，不扣费</p>
              </div>
              <button
                type="button"
                disabled={monthlyPassInterested}
                onClick={onRegisterMonthlyInterest}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-2xl border border-soft bg-elevated px-3.5 text-xs font-medium text-ink transition hover:bg-warm disabled:border-[#4F7E7B] disabled:bg-[#E7F0EE] disabled:text-[#2A4D50]"
              >
                {monthlyPassInterested ? '已登记意向 ✓' : '登记意向'}
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              计划包含季节布置、街机外壳和卡带、更多语音转写额度及当期精装回忆画卷。
            </p>
          </section>
        </div>

        {/* Hidden form mount for Alipay pageExec POST submission */}
        <div ref={formHostRef} className="hidden" aria-hidden="true" />
      </motion.div>
    </motion.div>
  );
}
