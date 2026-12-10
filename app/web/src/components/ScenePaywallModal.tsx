import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { createAlipayOrder } from '../lib/api';
import { SCENE_META } from '../lib/scenes';
import type { HealthResponse } from '../types/domain';
import { GreenhouseBackdrop } from './GreenhouseBackdrop';

interface ScenePaywallModalProps {
  payMode: HealthResponse['payMode'] | 'offline';
  onClose: () => void;
}

export function ScenePaywallModal({ payMode, onClose }: ScenePaywallModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const formHostRef = useRef<HTMLDivElement>(null);
  const { id, sku, name, priceYuan, highlights } = SCENE_META.greenhouse;
  const isAlipayReady = payMode === 'sandbox' || payMode === 'production';

  const handlePayWithAlipay = async () => {
    if (submitting || !isAlipayReady) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const { formHtml } = await createAlipayOrder({ sku, sceneId: id });
      const host = formHostRef.current;
      if (!host) return;
      host.innerHTML = formHtml;
      const form = host.querySelector('form');
      if (!form) throw new Error('未收到有效的支付宝跳转表单，请稍后重试。');
      form.submit();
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
      aria-labelledby="scene-paywall-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        className="parchment-note paper-grain flex max-h-[90dvh] w-full max-w-[440px] flex-col overflow-hidden"
      >
        <header className="flex items-center justify-between gap-3 border-b border-[#3D2F26]/16 bg-[#EFE4D1]/95 px-5 py-3.5">
          <h2 id="scene-paywall-title" className="font-storybook text-base font-semibold text-[#2F2923]">
            {name}
          </h2>
          <button type="button" autoFocus onClick={onClose} className="paper-tag-btn bg-[#FAF5EB] px-2.5 py-1 text-xs">
            关闭
          </button>
        </header>
        <div className="space-y-3 overflow-y-auto px-5 py-4">
          <section className="rounded-2xl border border-[#8C6545]/55 bg-[#FAF5EB] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#5A4635]">单场景买断 · 无自动续费</p>
              <p className="font-storybook text-xl font-bold text-[#8F382E]">¥{priceYuan}</p>
            </div>
            <figure className="relative mx-auto mt-2 aspect-[3/4] w-full max-w-[160px] overflow-hidden rounded-xl border border-[#8C6545]/40">
              <GreenhouseBackdrop />
            </figure>
            <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#3D2F26]">
              {highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}
            </ul>
          </section>

          {errorMsg && <p role="alert" className="rounded-lg bg-[#FFF1F0] px-2.5 py-1.5 text-xs text-[#A8071A]">{errorMsg}</p>}
          <button
            type="button"
            disabled={submitting || !isAlipayReady}
            onClick={() => void handlePayWithAlipay()}
            className="w-full rounded-xl bg-[#8F382E] px-3 py-2.5 text-xs font-semibold text-[#FAF5EB] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {submitting ? '正在前往支付宝收银台…' : isAlipayReady ? `支付宝支付 ¥${priceYuan} · 解锁场景` : '支付宝暂不可用'}
          </button>
          <p className="text-center text-[10px] leading-relaxed text-[#6C6156]">
            洞屋、小院、日常记录与陪伴、原始记录查删与标准导出、基础轻分享卡、呼吸练习、复古街机和危机求助永久免费。
          </p>
        </div>
        <div ref={formHostRef} className="hidden" aria-hidden="true" />
      </motion.div>
    </div>
  );
}
