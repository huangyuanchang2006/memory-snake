import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { HealthResponse, MoltStage } from '../types/domain';
import { FRUIT_META } from '../game/palettes';
import { createAlipayOrder } from '../lib/api';

interface PaywallModalProps {
  stage: MoltStage;
  payMode: HealthResponse['payMode'] | 'offline';
  monthlyPassInterested: boolean;
  onRegisterMonthlyInterest: () => void;
  onClose: () => void;
}

export function PaywallModal({
  stage,
  payMode,
  monthlyPassInterested,
  onRegisterMonthlyInterest,
  onClose,
}: PaywallModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const formHostRef = useRef<HTMLDivElement | null>(null);

  const dominantMeta = FRUIT_META[stage.dominantFruit];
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
                  单阶段买断 · 付款即解锁
                </span>
                <h3 className="font-storybook mt-1.5 text-sm font-semibold text-[#2F2923]">
                  第 {stage.index} 阶段精装水彩回忆画卷 & 3 套定制明信片
                </h3>
                <p className="mt-0.5 text-[11px] text-[#6C6156]">
                  当前阶段主导色泽：{dominantMeta.name}（{dominantMeta.moltColor}）
                </p>
              </div>
              <div className="text-right">
                <p className="font-storybook text-xl font-bold text-[#8F382E]">¥9.90</p>
                <p className="text-[10px] text-[#6C6156]">/ 本阶段</p>
              </div>
            </div>

            <ul className="mt-3 space-y-1.5 border-t border-[#3D2F26]/12 pt-3 text-xs text-[#2F2923]">
              <li>• 解锁本阶段高清双版本水彩长卷 PNG 导出（含文字私藏版 / 去私密分享版）</li>
              <li>• 解锁 3 套定制水彩明信片模板（复古阁楼窗景风 / 手账风 / 极简色卡风）</li>
              <li>• 装订入室内「蜕皮纪念册」精装书架标记</li>
            </ul>

            {/* Alipay Payment Method Box */}
            <div className="mt-3.5 rounded-xl border border-[#1677FF]/35 bg-[#F2F7FF] p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#1677FF] text-xs font-bold text-white">
                    支
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-[#1D2939]">支付宝网页支付（Alipay）</p>
                    <p className="text-[10px] text-[#475467]">
                      {payMode === 'sandbox'
                        ? '当前为支付宝官方沙箱收银台（alipay.trade.page.pay）'
                        : payMode === 'production'
                          ? '支付宝官方网页收银台（支持 PC 与手机浏览器）'
                          : '当前为静态演示环境，需启动本机服务端唤起支付宝收银台'}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#1677FF]/12 px-2 py-0.5 text-[10px] font-medium text-[#1677FF]">
                  已选
                </span>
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
                className="mt-3 w-full rounded-xl bg-[#1677FF] py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0958D9] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {submitting
                  ? '正在前往支付宝收银台…'
                  : isAlipayReady
                    ? '立即使用支付宝支付 ¥9.90'
                    : '需连接本机服务端以唤起支付宝沙箱'}
              </button>

              <p className="mt-2 text-[10px] leading-relaxed text-[#475467]">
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
