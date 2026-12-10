import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { HealthResponse, JournalEntry, MoltStage } from '../types/domain';
import { FRUIT_META } from '../game/palettes';
import { createAlipayOrder } from '../lib/api';
import { summarizeStageKeepsake } from '../lib/share';
import type { ExporterTab } from './ShareCardExporter';
import { FruitIcon } from './SnakeIllustration';

const art = `${import.meta.env.BASE_URL}art/`;

interface PaywallModalProps {
  stage: MoltStage;
  entries: JournalEntry[];
  snakeName: string;
  onPreviewKeepsake: (stage: MoltStage, tab: ExporterTab) => void;
  payMode: HealthResponse['payMode'] | 'offline';
  monthlyPassInterested: boolean;
  onRegisterMonthlyInterest: () => void;
  onClose: () => void;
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
}: PaywallModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const formHostRef = useRef<HTMLDivElement | null>(null);

  const dominantMeta = FRUIT_META[stage.dominantFruit];
  const { stageEntriesCount, totalFruits } = summarizeStageKeepsake(stage, entries);
  const isAlipayReady = payMode === 'sandbox' || payMode === 'production';

  const handlePayWithAlipay = async () => {
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await createAlipayOrder({
        stageId: stage.id,
        stageIndex: stage.index,
        sku: 'stage_keepsake_scroll',
      });
      if (!formHostRef.current) return;
      formHostRef.current.innerHTML = res.formHtml;
      const form = formHostRef.current.querySelector('form');
      if (form) {
        form.submit();
      } else {
        setErrorMsg('未收到有效的支付宝跳转表单，请检查服务端日志。');
        setSubmitting(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '发起支付宝收银台失败，请稍后重试。');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2F2923]/50 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="精装回忆画卷商品与支付宝收款页"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        className="parchment-note paper-grain flex max-h-[90vh] w-full max-w-[480px] flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#3D2F26]/16 bg-[#EFE4D1]/95 px-5 py-3.5">
          <div>
            <p className="text-[10px] tracking-wider text-[#6C6156]">SNACKSNAKE · 情绪贪吃蛇</p>
            <h2 className="font-storybook text-base font-semibold text-[#2F2923]">
              精装水彩回忆画卷 · 商品与支付
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="paper-tag-btn bg-[#FAF5EB] px-2.5 py-1 text-xs text-[#2F2923]"
          >
            关闭
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Primary SKU Card (¥9.90) */}
          <section className="rounded-2xl border-2 border-[#3D2F26]/75 bg-[#FAF5EB] p-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-full bg-[#EFE4D1] px-2.5 py-0.5 text-[10px] font-medium text-[#5A4635]">
                  单阶段买断 · 无自动续费
                </span>
                <h3 className="font-storybook mt-1.5 text-sm font-semibold text-[#2F2923]">
                  第 {stage.index} 阶段精装水彩回忆画卷 & 3 套定制明信片
                </h3>
              </div>
              <div className="text-right">
                <p className="font-storybook text-xl font-bold text-[#8F382E]">¥9.90</p>
                <p className="text-[10px] text-[#6C6156]">/ 本阶段</p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-[#B68D65]/55 bg-[#F3EDE2] p-2">
              <figure className="min-w-0 overflow-hidden rounded-lg border border-[#8C6545]/40 bg-[#FAF5EB]">
                <div className="relative h-25 overflow-hidden bg-[#F3EDE2]">
                  <img src={`${art}card4-keepsake-scroll-art.webp`} alt="" className="h-full w-full object-cover" />
                  <img src={`${art}snake-${stage.dominantFruit}.webp`} alt="" className="absolute right-1 bottom-0 h-16 w-16 object-contain" />
                  <span className="absolute top-1.5 left-1.5 rounded-sm bg-[#FAF5EB] px-1.5 py-0.5 font-mono text-[9px] text-[#3D2F26]">
                    NO. {String(stage.index).padStart(2, '0')}
                  </span>
                </div>
                <figcaption className="space-y-1 px-2 py-1.5">
                  <p className="font-storybook break-all text-[11px] font-semibold">{snakeName || '小蛇'}的水彩长卷</p>
                  <p className="flex flex-wrap items-center gap-x-1 text-[10px] text-[#6C6156]">
                    <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: dominantMeta.moltColor }} />
                    {dominantMeta.name} <span className="font-mono">{dominantMeta.moltColor}</span>
                  </p>
                  <p className="text-[10px] text-[#6C6156]">{stageEntriesCount} 条记录 · {totalFruits} 颗果子</p>
                </figcaption>
              </figure>

              <div className="grid min-w-0 grid-cols-2 gap-1.5 text-center text-[10px] leading-tight text-[#3D2F26]">
                <figure className="col-span-2 overflow-hidden rounded-md border border-[#8C6545]/35 bg-[#FAF5EB]">
                  <img src={`${art}bg-attic-day.webp`} alt="" className="h-11 w-full object-cover" />
                  <figcaption className="px-0.5 py-1">复古洞屋窗景</figcaption>
                </figure>
                <figure className="overflow-hidden rounded-md border border-[#8C6545]/35 bg-[#FAF5EB]">
                  <div className="m-1 flex h-8 items-center justify-center rounded-sm border border-dashed border-[#B68D65] bg-[#F3EDE2]">
                    <FruitIcon fruitType={stage.dominantFruit} className="h-5 w-5" />
                  </div>
                  <figcaption className="px-0.5 pb-1">手账切片</figcaption>
                </figure>
                <figure className="overflow-hidden rounded-md border border-[#8C6545]/35 bg-[#FAF5EB]">
                  <div className="m-1 h-8 rounded-sm" style={{ backgroundColor: dominantMeta.moltColor }} />
                  <figcaption className="px-0.5 pb-1">极简色卡</figcaption>
                </figure>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => onPreviewKeepsake(stage, 'premium_scroll')}
              className="mt-2.5 rounded-lg border border-[#B68D65] bg-[#FAF5EB] px-3 py-1.5 text-[11px] font-medium text-[#3D2F26] hover:bg-[#F3EDE2] disabled:opacity-55"
            >
              先看完整大图试阅
            </button>

            <div className="mt-3 grid grid-cols-2 divide-x divide-[#8C6545]/25 rounded-xl border border-[#B68D65]/50 bg-[#F3EDE2] text-[11px] leading-relaxed text-[#2F2923]">
              <section className="min-w-0 p-2.5">
                <h4 className="font-storybook font-semibold text-[#3D2F26]">永久免费</h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-3">
                  <li>日常记录与陪伴</li>
                  <li>原始记录查删与 MD / JSON 导出</li>
                  <li>去私密轻分享卡</li>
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

            {/* Alipay Payment Method Box */}
            <div className="mt-3.5 rounded-xl border border-[#B68D65]/60 bg-[#F3EDE2] p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#1677FF] text-xs font-bold text-white">
                    支
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-[#2F2923]">支付宝网页支付（Alipay）</p>
                    <p className="text-[10px] text-[#6C6156]">
                      {payMode === 'sandbox'
                        ? '当前为支付宝官方沙箱收银台（alipay.trade.page.pay）'
                        : payMode === 'production'
                          ? '支付宝官方网页收银台（支持 PC 与手机浏览器）'
                          : '当前为静态演示环境，需启动本机服务端唤起支付宝收银台'}
                    </p>
                  </div>
                </div>
              </div>

              {errorMsg && (
                <p className="mt-2 rounded-lg bg-[#FFF1F0] px-2.5 py-1.5 text-[11px] text-[#A8071A]" role="alert">
                  {errorMsg}
                </p>
              )}

              <button
                type="button"
                disabled={submitting || !isAlipayReady}
                onClick={() => void handlePayWithAlipay()}
                className="mt-3 w-full rounded-xl bg-[#8F382E] px-3 py-2.5 text-xs font-semibold text-[#FAF5EB] shadow-xs transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
              >
                {submitting
                  ? '正在前往支付宝收银台…'
                  : isAlipayReady
                    ? `支付宝支付 ¥9.90 · 解锁第 ${stage.index} 阶段精装套装`
                    : '支付宝暂不可用'}
              </button>

              <p className="mt-2 text-[10px] leading-relaxed text-[#6C6156]">
                安全说明：付款结果仅以服务端支付宝验签通知或主动查单返回 `TRADE_SUCCESS` 为准，绝不仅凭前端回跳参数发放权益。
              </p>
            </div>
          </section>

          {/* Tier 2: Monthly Pass Interest Registration (No Auto-billing) */}
          <section className="rounded-2xl border border-[#3D2F26]/28 bg-[#F3EDE2]/85 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-storybook text-xs font-semibold text-[#2F2923]">
                  SnackSnake 陪伴月卡（敬请期待）
                </h3>
                <p className="mt-0.5 text-[11px] text-[#6C6156]">
                  计划定价锚点 ¥19/月 · 赛时不扣费，仅开放意向登记
                </p>
              </div>
              <button
                type="button"
                disabled={monthlyPassInterested}
                onClick={onRegisterMonthlyInterest}
                className="shrink-0 rounded-xl border border-[#3D2F26]/55 bg-[#FAF5EB] px-3 py-1.5 text-[11px] font-medium text-[#2F2923] hover:bg-[#3D2F26] hover:text-[#FAF5EB] disabled:border-[#4F7E7B] disabled:bg-[#E7F0EE] disabled:text-[#2A4D50]"
              >
                {monthlyPassInterested ? '已登记上线提醒 ✓' : '预约上线 / 意向登记'}
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[#6C6156]">
              规划权益：洞屋季节氛围与摆件、游戏机限定外壳/卡带、更高语音转写额度、包含当期精装回忆画卷。
            </p>
          </section>

          {/* Permanent Free Data Sovereignty Pledge */}
          <p className="text-center text-[10px] leading-relaxed text-[#6C6156]">
            永久免费承诺：日常倾诉陪伴、原始文字/原声查看与删除、标准 Markdown / JSON 导出及基础去私密轻分享卡永久免费。
          </p>
        </div>

        {/* Hidden form mount for Alipay pageExec POST submission */}
        <div ref={formHostRef} className="hidden" aria-hidden="true" />
      </motion.div>
    </div>
  );
}
