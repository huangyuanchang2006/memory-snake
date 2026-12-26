import { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useRestrainedMotion } from '../lib/motion';
import { formatPendingOrderLabel } from '../lib/pendingOrder';
import { SCENE_META } from '../lib/scenes';
import type { HealthResponse, OrderRecord } from '../types/domain';
import { GreenhouseBackdrop } from './GreenhouseBackdrop';
import { CompanionStaticPose } from './KeepsakeVisuals';
import {
  PENDING_ORDER_BANNER_TITLE,
  POST_PAYMENT_GUIDE,
  usePaymentCheckout,
} from './usePaymentCheckout';

const GREENHOUSE_PERKS = [
  { title: '3 盆室内植物', note: '双倍鳞光 · 12% 稀有' },
  { title: '常驻落雨声与风灯', note: '呼吸练习可伴雨' },
  { title: '3 件温室限定小物', note: '免费鳞光直接兑换' },
  { title: '雨夜花房画框', note: '分享卡专属底纹' },
] as const;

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
  const panelRef = useRef<HTMLDivElement | null>(null);
  const { id, sku, name, priceYuan } = SCENE_META.greenhouse;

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

  const isUnlocked = !submitting && pendingNotice?.kind === 'unlocked';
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
      aria-labelledby="scene-paywall-title"
    >
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        variants={panelVariants}
        className="modal-surface flex max-h-[90dvh] w-full max-w-[420px] flex-col overflow-hidden bg-elevated outline-none"
      >
        {/* Segment 1: Full-Bleed Immersive Conservatory Hero */}
        <header className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-[#263C40]">
          <GreenhouseBackdrop />
          <CompanionStaticPose
            frame={8}
            className="pointer-events-none absolute bottom-1.5 left-1/2 aspect-[19/10] w-[36%] -translate-x-1/2 drop-shadow-[0_3px_8px_rgba(20,30,32,0.45)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28"
            style={{
              background:
                'linear-gradient(0deg, rgba(16,28,31,0.92) 0%, rgba(16,28,31,0.58) 54%, transparent 100%)',
            }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="tactile-press absolute top-2.5 right-2.5 z-20 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#FFFDF9]/20 bg-[#1B2B2E]/62 text-[#FFFDF9] shadow-xs backdrop-blur-[4px] hover:bg-[#1B2B2E]/82"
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

          <div className="absolute right-4 bottom-3 left-4 z-10 flex items-end justify-between gap-2 text-[#FFFDF9] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            <div className="min-w-0">
              <h2
                id="scene-paywall-title"
                className="font-storybook truncate text-lg font-semibold tracking-wide"
              >
                {name}
              </h2>
              <p className="text-xs text-[#F2F7F5]">
                {isUnlocked ? '已买断解锁 · 永久可用' : '单次买断 · 永久使用'}
              </p>
            </div>
            {isUnlocked ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#2A4D50]/90 px-2.5 py-1 text-xs font-semibold text-[#FFFDF9]">
                <span aria-hidden="true">✓</span>
                <span>已解锁</span>
              </span>
            ) : (
              <span className="font-storybook shrink-0 text-2xl leading-none font-bold tabular-nums">
                ¥{priceYuan}
              </span>
            )}
          </div>
        </header>

        {/* Segment 2: Airy Borderless Value List (zero 2x2 bento cards) */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 pt-4 pb-6">
          {/* Pending order / bfcache recovery banner */}
          <AnimatePresence mode="wait">
            {isUnlocked && pendingNotice?.kind === 'unlocked' ? (
              <motion.section
                key="scene-unlocked-notice"
                variants={confirmVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="status"
                className="rounded-2xl bg-[#EEF5F3] px-4 py-3.5 text-xs text-[#2A4D50]"
              >
                <p className="font-storybook flex items-center gap-1.5 text-sm font-semibold">
                  <span aria-hidden="true">✓</span>
                  <span>{pendingNotice.message}</span>
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-[#3D5A5C] select-all">
                  订单号：{pendingNotice.outTradeNo}
                </p>
              </motion.section>
            ) : hasActivePending && pendingOrder ? (
              <motion.section
                key={`scene-pending-${pendingOrder.outTradeNo}`}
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
                key={`scene-settled-${pendingNotice.outTradeNo}`}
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

          <ul className="divide-y divide-soft text-[13px]">
            {GREENHOUSE_PERKS.map((perk) => (
              <li
                key={perk.title}
                className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <span className="font-medium text-ink">{perk.title}</span>
                <span className="shrink-0 text-xs text-[#6C6156]">{perk.note}</span>
              </li>
            ))}
          </ul>

          <p className="border-t border-soft pt-3 text-xs leading-relaxed text-[#5A4E43]">
            洞屋、小院、日记、基础分享卡、
            <span className="whitespace-nowrap">呼吸与危机求助永久免费。</span>
          </p>
        </div>

        {/* Segment 3: Fixed Sticky Footer (adapts cleanly to Unlocked / Offline / Pending / Ready) */}
        <footer className="shrink-0 border-t border-soft bg-surface px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          {isUnlocked ? (
            <>
              <motion.button
                type="button"
                whileTap={tap}
                onClick={onClose}
                className="tactile-press inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#2A4D50] px-4 text-sm font-semibold text-[#FFFDF9] shadow-xs hover:bg-[#223E40]"
              >
                返回查看已解锁场景
              </motion.button>
              <p className="mt-2 text-center text-[11.5px] leading-relaxed text-[#6C6156] text-balance">
                权益已保存在本机，随时可进入温室，无需重复付款。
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
                      role="alert"
                      className="mt-2 border-l-2 border-[#8F382E] pl-2.5 text-xs leading-relaxed text-[#8F382E]"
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
                            ? `如未付款，重新发起支付宝支付 ¥${priceYuan}`
                            : `支付宝支付 ¥${priceYuan} · 解锁温室`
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

        <div ref={formHostRef} className="hidden" aria-hidden="true" />
      </motion.div>
    </motion.div>
  );
}
