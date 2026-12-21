import { useEffect, useEffectEvent, useState } from 'react';
import { queryAlipayOrder, type QueryOrderResponse } from '../lib/api';
import { resolvePaymentResult } from '../lib/paymentResult';
import { getDlcSceneMeta } from '../lib/scenes';
import type { DlcSceneId, MoltStage } from '../types/domain';

interface PaymentResultProps {
  outTradeNo: string | null;
  stages: readonly MoltStage[];
  unlockedScenes: readonly DlcSceneId[];
  storageError?: string | null;
  onUnlocked: (stageId: string, outTradeNo: string) => Promise<boolean>;
  onUnlockedScene: (scene: DlcSceneId, outTradeNo: string) => Promise<boolean>;
  onEnterUnlockedScene: (scene: DlcSceneId) => void;
  onOpenUnlockedExporter?: (stageId: string) => void;
  onReturnHome: () => void;
}

export function PaymentResult({
  outTradeNo, stages, unlockedScenes, storageError, onUnlocked, onUnlockedScene,
  onEnterUnlockedScene, onOpenUnlockedExporter, onReturnHome,
}: PaymentResultProps) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<(QueryOrderResponse & { committed: boolean }) | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const retry = () => {
    setResult(null);
    setErrorMsg(null);
    setAttempt((value) => value + 1);
  };
  const loading = !!outTradeNo && !result && !errorMsg;
  const payment = result && outTradeNo
    ? resolvePaymentResult(result, outTradeNo, stages, unlockedScenes)
    : null;
  const purchasedScene = payment?.kind === 'scene' && payment.saved && result?.committed ? payment.sceneId : undefined;
  const sceneMeta = getDlcSceneMeta(purchasedScene);
  const stageId = payment?.kind === 'scroll' && payment.saved && result?.committed ? payment.stageId : undefined;
  const awaitingSave = (payment?.kind === 'scroll' || payment?.kind === 'scene') && (!payment.saved || !result?.committed);

  const applyPayment = useEffectEvent(async (data: QueryOrderResponse, tradeNo: string) => {
    const target = resolvePaymentResult(data, tradeNo, stages, unlockedScenes);
    if (target.kind === 'scroll') return onUnlocked(target.stageId, tradeNo);
    if (target.kind === 'scene') return onUnlockedScene(target.sceneId, tradeNo);
    return false;
  });

  useEffect(() => {
    if (!outTradeNo) return;
    let active = true;
    queryAlipayOrder(outTradeNo).then(async (data) => {
      if (!active) return;
      const committed = await applyPayment(data, outTradeNo).catch(() => false);
      if (active) setResult({ ...data, committed });
    }).catch((err) => {
      if (active) setErrorMsg(err instanceof Error ? err.message : '暂时无法查到该笔订单状态，请稍后重试。');
    });
    return () => { active = false; };
  }, [outTradeNo, attempt]);

  return (
    <div className="paper-grain flex min-h-[100dvh] items-center justify-center px-4 py-8 text-[#2F2923]">
      <main className="parchment-note w-full max-w-[440px] p-6">
        <p className="text-[11px] tracking-wider text-[#6C6156]">SNACKSNAKE · 情绪贪吃蛇</p>
        <h1 className="font-storybook mt-1 text-lg font-semibold text-[#2F2923]">
          支付宝订单状态确认
        </h1>

        {!outTradeNo ? (
          <div className="mt-4 rounded-xl border border-[#3D2F26]/20 bg-[#F3EDE2]/80 p-4 text-xs leading-relaxed text-[#5C4E41]">
            <p className="font-medium text-[#2F2923]">当前未携带订单号参数</p>
            <p className="mt-1.5">
              本页面仅用于接收支付宝网页支付回跳，并通过服务端主动查单（`alipay.trade.query`）核实交易状态。未指定订单时不会自动发放任何权益。
            </p>
          </div>
        ) : loading ? (
          <div className="mt-4 rounded-xl border border-[#3D2F26]/20 bg-[#F3EDE2]/80 p-4 text-xs text-[#5C4E41]">
            正在向服务端核验订单 <span className="font-mono">{outTradeNo}</span> 的真实支付结果…
          </div>
        ) : errorMsg || payment?.kind === 'unconfirmed' ? (
          <div
            className="mt-4 rounded-xl border border-[#8F382E]/40 bg-[#FFF5F4] p-4 text-xs text-[#8F382E]"
            role="alert"
          >
            <p className="font-medium">暂未确认支付结果</p>
            <p className="mt-1">{errorMsg || '订单信息与支付结果暂时无法核对，请保留订单号，稍后重试。'}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-3 rounded-lg border border-[#8F382E] px-3 py-1.5 text-xs font-medium text-[#8F382E] hover:bg-[#8F382E] hover:text-white"
            >
              重新查询订单状态
            </button>
          </div>
        ) : payment?.kind === 'unbound' || payment?.kind === 'missingStage' || awaitingSave ? (
          <div className="mt-4 rounded-xl border border-[#B68D65]/60 bg-[#F7ECDA] p-4 text-xs leading-relaxed text-[#5A4635]" role="alert">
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
            <p className="mt-1 break-all font-mono">{outTradeNo}</p>
            <button type="button" onClick={retry} className="mt-3 rounded-lg border border-[#3D2F26] bg-[#FAF5EB] px-3 py-1.5 font-medium text-[#2F2923]">
              重新查询订单状态
            </button>
          </div>
        ) : result && (purchasedScene || stageId) ? (
          <div
            className="mt-4 rounded-xl border border-[#4F7E7B]/50 bg-[#EEF5F3] p-4 text-xs text-[#2A4D50]"
            role="status"
          >
            <p className="font-storybook text-sm font-semibold">
              已核验付款成功 · {sceneMeta?.name ?? '精装水彩回忆画卷'}已解锁
            </p>
            <dl className="mt-2.5 space-y-1 text-[11px] text-[#3D5A5C]">
              <div className="flex justify-between gap-2">
                <dt>商户订单号</dt>
                <dd className="font-mono">{result.order.outTradeNo}</dd>
              </div>
              {result.order.alipayTradeNo && (
                <div className="flex justify-between gap-2">
                  <dt>支付宝交易号</dt>
                  <dd className="font-mono">{result.order.alipayTradeNo}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt>支付金额</dt>
                <dd className="font-mono">¥{result.order.totalAmount}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>交易状态</dt>
                <dd className="font-mono">{result.tradeStatus}</dd>
              </div>
            </dl>
            {stageId && (
              <p className="mt-2.5 text-[11px]">
                回到洞屋打开「蜕皮纪念册」，即可导出本阶段高清双版本水彩长卷与 3 套定制明信片。
              </p>
            )}
          </div>
        ) : payment?.kind === 'refunded' || payment?.kind === 'closed' ? (
          <p className="mt-4 rounded-xl border border-[#B68D65]/60 bg-[#F7ECDA] p-4 text-xs">
            {payment.kind === 'refunded' ? '此订单已退款。' : '此订单已关闭。'}
          </p>
        ) : (
          <div className="mt-4 rounded-xl border border-[#B68D65]/60 bg-[#F7ECDA] p-4 text-xs text-[#5A4635]">
            <p className="font-medium text-[#2F2923]">订单尚未完成付款（{result?.tradeStatus || 'WAIT_BUYER_PAY'}）</p>
            <p className="mt-1">
              商户订单号：<span className="font-mono">{outTradeNo}</span>
            </p>
            <p className="mt-1 text-[11px]">
              如果你刚刚在支付宝完成付款，请稍等片刻点击下方按钮重新向服务端查单确认。
            </p>
            <button
              type="button"
              onClick={retry}
              className="mt-3 rounded-lg border border-[#3D2F26] bg-[#FAF5EB] px-3 py-1.5 text-xs font-medium text-[#2F2923]"
            >
              刷新查询结果
            </button>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#3D2F26]/14 pt-4">
          <p className="w-full text-[10px] text-[#6C6156]">
            前台回跳仅作通知，最终结果以服务端查单/验签为准。
          </p>
          {!loading && !errorMsg && purchasedScene && sceneMeta && (
            <button
              type="button"
              onClick={() => onEnterUnlockedScene(purchasedScene)}
              className="rounded-xl border border-[#2A4D50] bg-[#2A4D50] px-4 py-2 text-xs font-semibold text-[#FAF5EB] hover:opacity-90"
            >
              立即进入{sceneMeta.name}
            </button>
          )}
          {!loading && !errorMsg && stageId && onOpenUnlockedExporter && (
            <button
              type="button"
              onClick={() => onOpenUnlockedExporter(stageId)}
              className="rounded-xl border border-[#2A4D50] bg-[#2A4D50] px-4 py-2 text-xs font-semibold text-[#FAF5EB] hover:opacity-90"
            >
              立即查看并导出精装画卷
            </button>
          )}
          <button
            type="button"
            onClick={onReturnHome}
            className="shrink-0 rounded-xl border border-[#8C6545] bg-[#FAF5EB] px-4 py-2 text-xs font-medium text-[#3D2F26] hover:bg-[#F3EDE2]"
          >
            返回洞屋
          </button>
        </div>
      </main>
    </div>
  );
}
